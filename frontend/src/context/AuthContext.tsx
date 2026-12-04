import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_DEMO_ROLE, type DemoRoleConfig } from '@/config/demoRoles';
import {
  clearStoredSession,
  getStoredOrgJson,
  getStoredToken,
  getStoredUserJson,
  setStoredSession,
} from '@/lib/api';
import { authApi } from '@/services/api';
import type { Organization, User } from '@/types';

interface AuthContextValue {
  user: User | null;
  organization: Organization | null;
  loading: boolean;
  error: string | null;
  isAuthenticated: boolean;
  switchRole: (roleConfig: DemoRoleConfig) => Promise<User>;
  retryAutoLogin: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => getStoredUserJson<User>());
  const [organization, setOrganization] = useState<Organization | null>(() =>
    getStoredOrgJson<Organization>(),
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const establishDefaultSession = useCallback(async () => {
    setError(null);
    const res = await authApi.login(DEFAULT_DEMO_ROLE.email, DEFAULT_DEMO_ROLE.password);
    setStoredSession(res.token, res.user, res.organization);
    setUser(res.user);
    setOrganization(res.organization);
  }, []);

  const initSession = useCallback(async () => {
    setLoading(true);
    setError(null);

    const token = getStoredToken();
    if (token) {
      try {
        const me = await authApi.me();
        setUser(me.user);
        setOrganization(me.organization);
        setStoredSession(token, me.user, me.organization);
        setLoading(false);
        return;
      } catch {
        clearStoredSession();
      }
    }

    try {
      await establishDefaultSession();
    } catch (err) {
      clearStoredSession();
      setUser(null);
      setOrganization(null);
      setError(
        err instanceof Error ? err.message : 'Unable to connect to the consortium session.',
      );
    } finally {
      setLoading(false);
    }
  }, [establishDefaultSession]);

  const refreshMe = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      await initSession();
      return;
    }
    try {
      const me = await authApi.me();
      setUser(me.user);
      setOrganization(me.organization);
      setStoredSession(token, me.user, me.organization);
    } catch {
      clearStoredSession();
      await initSession();
    }
  }, [initSession]);

  useEffect(() => {
    void initSession();
  }, [initSession]);

  const switchRole = useCallback(async (roleConfig: DemoRoleConfig) => {
    const res = await authApi.login(roleConfig.email, roleConfig.password);
    setStoredSession(res.token, res.user, res.organization);
    setUser(res.user);
    setOrganization(res.organization);
    return res.user;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        organization,
        loading,
        error,
        isAuthenticated: Boolean(user),
        switchRole,
        retryAutoLogin: initSession,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
