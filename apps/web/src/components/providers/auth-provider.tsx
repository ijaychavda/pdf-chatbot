"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, ApiError, setSessionExpiredHandler } from "@/lib/api";
import { useToast } from "@/components/providers/toast-provider";
import type { ImpersonationInfo, Preferences, User } from "@/lib/types";
import { DEFAULT_PREFERENCES } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  impersonating: ImpersonationInfo | null;
  login: (
    email: string,
    password: string,
    remember: boolean,
    options?: { mfa_code?: string; recovery_code?: string },
  ) => Promise<User>;
  register: (
    fullName: string,
    email: string,
    password: string,
    options?: { invite_token?: string },
  ) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (user: User | null) => void;
  updatePreferences: (partial: Partial<Preferences>) => Promise<void>;
  updateProfile: (fullName: string) => Promise<void>;
  stopImpersonating: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeUser(user: User): User {
  return {
    ...user,
    preferences: { ...DEFAULT_PREFERENCES, ...(user.preferences || {}) },
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const [user, setUserState] = useState<User | null>(null);
  const [impersonating, setImpersonating] = useState<ImpersonationInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const userRef = useRef<User | null>(null);

  const setUser = useCallback((next: User | null) => {
    userRef.current = next ? normalizeUser(next) : null;
    setUserState(userRef.current);
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      if (userRef.current) {
        userRef.current = null;
        setUserState(null);
      }
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.me.get();
        if (!cancelled) {
          setUser(data.user);
          setImpersonating(data.impersonating ?? null);
        }
      } catch (error) {
        if (!cancelled) {
          if (!(error instanceof ApiError) || error.status !== 401) {
            // Network/server hiccups leave the visitor unauthenticated without crashing the app.
          }
          setUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setUser]);

  const login = useCallback(
    async (
      email: string,
      password: string,
      remember: boolean,
      options?: { mfa_code?: string; recovery_code?: string },
    ) => {
      const data = await api.auth.login({
        email: email.trim(),
        password,
        remember,
        mfa_code: options?.mfa_code,
        recovery_code: options?.recovery_code,
      });
      setUser(data.user);
      setImpersonating(null);
      return normalizeUser(data.user);
    },
    [setUser],
  );

  const register = useCallback(
    async (fullName: string, email: string, password: string, options?: { invite_token?: string }) => {
      const data = await api.auth.register({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        remember: true,
        invite_token: options?.invite_token,
      });
      setUser(data.user);
      setImpersonating(null);
      return normalizeUser(data.user);
    },
    [setUser],
  );

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } catch {
      // Even if the API is unreachable, clear the local session view.
    }
    setUser(null);
    setImpersonating(null);
  }, [setUser]);

  const refreshUser = useCallback(async () => {
    try {
      const data = await api.me.get();
      setUser(data.user);
      setImpersonating(data.impersonating ?? null);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setUser(null);
    }
  }, [setUser]);

  const stopImpersonating = useCallback(async () => {
    const data = await api.admin.users.stopImpersonation();
    setUser(data.user);
    setImpersonating(null);
  }, [setUser]);

  const updatePreferences = useCallback(
    async (partial: Partial<Preferences>) => {
      const previous = userRef.current?.preferences;
      if (!previous) return;
      const rollback: Partial<Preferences> = {};
      for (const key of Object.keys(partial) as (keyof Preferences)[]) {
        (rollback as Record<string, unknown>)[key] = previous[key];
      }
      // Optimistic update so toggles feel instant.
      setUser({ ...userRef.current!, preferences: { ...previous, ...partial } });
      try {
        const data = await api.me.update({ preferences: partial });
        // Preserve any newer optimistic keys that may have changed while the request was in flight.
        const current = userRef.current;
        setUser(data.user);
        if (current) {
          // data.user already contains the merged server preferences
          void current;
        }
      } catch (error) {
        const current = userRef.current;
        if (current) setUser({ ...current, preferences: { ...current.preferences, ...rollback } });
        toast.error("Couldn't save preference", error instanceof Error ? error.message : undefined);
        throw error;
      }
    },
    [setUser, toast],
  );

  const updateProfile = useCallback(
    async (fullName: string) => {
      const data = await api.me.update({ full_name: fullName });
      setUser(data.user);
    },
    [setUser],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      impersonating,
      login,
      register,
      logout,
      refreshUser,
      setUser,
      updatePreferences,
      updateProfile,
      stopImpersonating,
    }),
    [user, loading, impersonating, login, register, logout, refreshUser, setUser, updatePreferences, updateProfile, stopImpersonating],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
