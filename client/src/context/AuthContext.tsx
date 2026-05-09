import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  fetchMe,
  login as apiLogin,
  register as apiRegister,
  registerWithInvite as apiRegisterWithInvite,
} from '../services/auth';
import { ApiError } from '../lib/api';
import { clearSession, getStoredUserJson, getToken, setAccessTokens, setSession } from '../lib/session';
import type { User } from '../types';

type AuthCtx = {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName?: string) => Promise<void>;
  registerFromInvite: (
    inviteToken: string,
    email: string,
    password: string,
    fullName?: string,
    phone?: string
  ) => Promise<void>;
  completeOAuth: (accessToken: string, refreshToken: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const t = getToken();
    if (!t) {
      setUser(null);
      return;
    }
    const data = await fetchMe();
    setUser(data);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const t = getToken();
      const raw = getStoredUserJson();
      if (!t || !raw) {
        if (!cancelled) {
          setUser(null);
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
  }, []);

  const doRegister = useCallback(async (email: string, password: string, fullName?: string) => {
    const res = await apiRegister(email, password, fullName);
    setSession(res.accessToken, res.refreshToken, JSON.stringify(res.user));
    setUser(res.user);
  }, []);

  const doRegisterFromInvite = useCallback(
    async (inviteToken: string, email: string, password: string, fullName?: string, phone?: string) => {
      const res = await apiRegisterWithInvite(inviteToken, { email, password, fullName, phone });
      setSession(res.accessToken, res.refreshToken, JSON.stringify(res.user));
      setUser(res.user);
    },
    []
  );

  const completeOAuth = useCallback(async (accessToken: string, refreshToken: string) => {
    setAccessTokens(accessToken, refreshToken);
    const me = await fetchMe();
    setSession(accessToken, refreshToken, JSON.stringify(me));
    setUser(me);
  }, []);

  const value = useMemo(
    () => ({
      user,
      ready,
      login: doLogin,
      register: doRegister,
      registerFromInvite: doRegisterFromInvite,
      completeOAuth,
      logout,
      refreshUser,
    }),
    [user, ready, doLogin, doRegister, doRegisterFromInvite, completeOAuth, logout, refreshUser]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
